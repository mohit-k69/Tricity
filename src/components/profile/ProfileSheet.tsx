import {useState} from 'react';
import type {AuthState} from '../../context/AuthContext';
import type {AuthResult} from '../../types/auth';
import {BottomSheet} from '../layout/BottomSheet';
import {GuestSignIn} from './GuestSignIn';
import {PROFILE_TITLE_ID, type ShowMessage} from './profileShared';
import {SignedInProfile} from './SignedInProfile';

interface ProfileSheetProps {
  isOpen: boolean;
  onClose: () => void;
  auth: AuthState;
  onShowMessage: ShowMessage;
}

/**
 * Profile entry point. Guests sign in or sign up in one flow (email, then
 * password); signed-in users see their name, email, bookings and sign out.
 */
export function ProfileSheet({isOpen, onClose, auth, onShowMessage}: ProfileSheetProps) {
  // Set right after an email sign-up so the profile view invites a name.
  const [justCreatedAccount, setJustCreatedAccount] = useState(false);

  // Each time the sheet opens it starts without that invitation.
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setJustCreatedAccount(false);
  }

  const handleAuthenticated = ({user, isNewAccount}: AuthResult) => {
    if (isNewAccount && !user.name) {
      // Stay open on the profile so they can add a name straight away.
      setJustCreatedAccount(true);
      return;
    }
    onClose();
    onShowMessage(
      isNewAccount
        ? `Welcome to Tricity Auto${user.name ? `, ${user.name.split(' ')[0]}` : ''}!`
        : `Welcome back${user.name ? `, ${user.name.split(' ')[0]}` : ''}`,
    );
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} labelledBy={PROFILE_TITLE_ID}>
      {auth.user ? (
        <SignedInProfile
          key={auth.user.id}
          auth={auth}
          invitesName={justCreatedAccount}
          onClose={onClose}
          onShowMessage={onShowMessage}
        />
      ) : (
        <GuestSignIn
          key={isOpen ? 'open' : 'closed'}
          auth={auth}
          onAuthenticated={handleAuthenticated}
        />
      )}
    </BottomSheet>
  );
}
