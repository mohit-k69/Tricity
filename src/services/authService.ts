import type {Session, SupabaseClient, User} from '@supabase/supabase-js';
import {AuthError, type AuthResult, type AuthUser} from '../types/auth.ts';
import {
  isValidEmail,
  normalizeEmail,
  normalizeName,
  validatePassword,
} from '../utils/authValidation.ts';

/** The slice of the Supabase client the app's auth needs (also what tests fake). */
export type AuthClient = {
  auth: Pick<SupabaseClient['auth'], 'signInWithPassword' | 'signUp' | 'updateUser' | 'signOut'>;
  rpc: SupabaseClient['rpc'];
};

export interface AuthService {
  /**
   * One step for both sign-up and sign-in: signs in when the credentials
   * match, otherwise tries to create the account.
   */
  signInOrSignUp(email: string, password: string): Promise<AuthResult>;
  updateName(name: string): Promise<AuthUser>;
  signOut(): Promise<void>;
  /** Permanently deletes the signed-in user's account and bookings on the backend, then ends the session. */
  deleteAccount(): Promise<void>;
}

/** Supabase user -> the small shape the UI uses. */
export function toAuthUser(user: User): AuthUser {
  const metadataName = user.user_metadata?.name;
  return {
    id: user.id,
    name: typeof metadataName === 'string' ? metadataName : '',
    email: user.email ?? '',
    provider: user.app_metadata?.provider === 'google' ? 'google' : 'email',
  };
}

const WRONG_PASSWORD_MESSAGE = 'Incorrect password for this account. Please try again.';
const UNAVAILABLE_MESSAGE = "Couldn't reach Tricity Auto. Check your connection and try again.";

type ErrorLike = {code?: string; message?: string; status?: number} | null | undefined;

const isInvalidCredentials = (error: ErrorLike) =>
  error?.code === 'invalid_credentials' || /invalid login credentials/i.test(error?.message ?? '');

const isAlreadyRegistered = (error: ErrorLike) =>
  error?.code === 'user_already_exists' || /already registered/i.test(error?.message ?? '');

/** Maps any other Supabase failure to a message that is safe to show. */
function toAuthError(error: ErrorLike): AuthError {
  if (error?.code === 'weak_password') {
    return new AuthError('weak-password', 'Choose a stronger password (at least 6 characters).');
  }
  if (error?.code === 'over_request_rate_limit' || error?.status === 429) {
    return new AuthError('unavailable', 'Too many attempts. Please wait a moment and try again.');
  }
  return new AuthError('unavailable', UNAVAILABLE_MESSAGE);
}

/** The signed-in result, or an error when Supabase returned no session. */
function toResult(session: Session | null, isNewAccount: boolean): AuthResult {
  if (!session) throw new AuthError('unavailable', UNAVAILABLE_MESSAGE);
  return {user: toAuthUser(session.user), isNewAccount};
}

export function createAuthService(client: AuthClient): AuthService {
  const {auth} = client;

  return {
    async signInOrSignUp(rawEmail, password) {
      if (!isValidEmail(rawEmail)) {
        throw new AuthError('invalid-email', 'Enter a valid email address.');
      }
      const passwordProblem = validatePassword(password);
      if (passwordProblem) throw new AuthError('weak-password', passwordProblem);

      const email = normalizeEmail(rawEmail);

      // Step A: an existing account with this password signs straight in.
      const signIn = await auth.signInWithPassword({email, password});
      if (!signIn.error) return toResult(signIn.data.session, false);
      // Anything but "invalid credentials" (network, rate limit...) must not create accounts.
      if (!isInvalidCredentials(signIn.error)) throw toAuthError(signIn.error);

      // Step B: unknown email (or wrong password): try to create the account.
      const signUp = await auth.signUp({email, password});
      if (signUp.error) {
        if (isAlreadyRegistered(signUp.error)) {
          throw new AuthError('wrong-password', WRONG_PASSWORD_MESSAGE);
        }
        throw toAuthError(signUp.error);
      }
      // An existing email can come back as a "user" with no identities instead of an error.
      if (signUp.data.user?.identities?.length === 0) {
        throw new AuthError('wrong-password', WRONG_PASSWORD_MESSAGE);
      }
      // No session here would mean email confirmation is on in Supabase.
      return toResult(signUp.data.session, true);
    },

    async updateName(rawName) {
      const name = normalizeName(rawName);
      if (!name) {
        throw new AuthError('invalid-name', 'Enter your name (up to 60 characters).');
      }
      const {data, error} = await auth.updateUser({data: {name}});
      if (error || !data.user) {
        throw error?.code === 'session_not_found' || error?.status === 401
          ? new AuthError('not-signed-in', 'Please sign in again.')
          : new AuthError('unavailable', UNAVAILABLE_MESSAGE);
      }
      return toAuthUser(data.user);
    },

    async signOut() {
      const {error} = await auth.signOut();
      if (error) throw new AuthError('unavailable', UNAVAILABLE_MESSAGE);
    },

    async deleteAccount() {
      // Runs public.delete_my_account() (see supabase/migrations): only ever deletes the caller.
      const {error} = await client.rpc('delete_my_account');
      if (error) {
        if (error.code === 'PGRST202') {
          // The SQL migration hasn't been run on this Supabase project yet.
          throw new AuthError(
            'unavailable',
            "Account deletion isn't set up yet. Please try again later.",
          );
        }
        if (error.code === '28000' || error.code === 'PGRST301') {
          throw new AuthError('not-signed-in', 'Please sign in again.');
        }
        throw new AuthError('unavailable', "Couldn't delete your account. Please try again.");
      }
      // The user no longer exists, so just clear this device's session (errors are irrelevant now).
      await auth.signOut({scope: 'local'});
    },
  };
}
