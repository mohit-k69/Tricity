import {UserFacingError} from './errors.ts';

export type AuthProvider = 'email' | 'google';

export interface AuthUser {
  id: string;
  /** May be empty for email sign-ups until the user adds it. */
  name: string;
  email: string;
  provider: AuthProvider;
}

export interface AuthResult {
  user: AuthUser;
  /** True when this call created the account (first visit). */
  isNewAccount: boolean;
}

export type AuthErrorCode =
  | 'invalid-email'
  | 'weak-password'
  | 'wrong-password'
  | 'invalid-name'
  | 'not-signed-in'
  | 'unavailable';

export class AuthError extends UserFacingError {
  readonly code: AuthErrorCode;
  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}
