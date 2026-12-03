/** Heading id the profile sheet is labelled by (each view renders one heading with it). */
export const PROFILE_TITLE_ID = 'profile-sheet-title';
/** The one error line each profile view shows under its form. */
export const PROFILE_ERROR_ID = 'profile-auth-error';

/** Shows a toast once the sheet has closed. */
export type ShowMessage = (text: string, tone?: 'success') => void;
