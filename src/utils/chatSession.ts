/**
 * Whether the Rizz chat must be wiped because the signed-in account changed:
 * someone signed out (or deleted their account), or a different account is
 * now signed in. A guest signing in mid-chat keeps the conversation, so a
 * booking started as a guest can carry on.
 */
export function shouldClearChat(previousUserId: string | null, userId: string | null): boolean {
  return previousUserId !== null && previousUserId !== userId;
}
