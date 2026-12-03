/**
 * Base class for errors whose message was written for the user (plain,
 * friendly, no internals). Anything else is shown as a generic message.
 */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

export const GENERIC_ERROR_MESSAGE = 'Something went wrong. Please try again.';

/** The error's own message when it is safe to show, otherwise `fallback`. */
export function userMessage(error: unknown, fallback: string = GENERIC_ERROR_MESSAGE): string {
  return error instanceof UserFacingError ? error.message : fallback;
}
