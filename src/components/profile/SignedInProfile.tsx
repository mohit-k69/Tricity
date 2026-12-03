import {CalendarDays, Check, ChevronRight, CircleCheck, LogOut, Mail, Trash2} from 'lucide-react';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import type {AuthState} from '../../context/AuthContext';
import {userMessage} from '../../types/errors';
import {initialsFor, MAX_NAME_LENGTH, normalizeName} from '../../utils/authValidation';
import {MyBookingsView} from '../booking/MyBookingsView';
import {FieldLabel, FormError} from '../ui/Form';
import {Spinner} from '../ui/Spinner';
import {fieldClass} from '../ui/styles';
import {DeleteAccountConfirm} from './DeleteAccountConfirm';
import {PROFILE_ERROR_ID, PROFILE_TITLE_ID, type ShowMessage} from './profileShared';

/** Signed-in profile: name, email, bookings, sign out and delete account. */
export function SignedInProfile({
  auth,
  invitesName,
  onClose,
  onShowMessage,
}: {
  auth: AuthState;
  invitesName: boolean;
  onClose: () => void;
  onShowMessage: ShowMessage;
}) {
  const user = auth.user!;
  const [name, setName] = useState(user.name);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<'save' | 'sign-out' | 'delete' | null>(null);
  const [showSaved, setShowSaved] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isViewingBookings, setIsViewingBookings] = useState(false);
  const bookingsButtonRef = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!showSaved) return;
    const timeout = window.setTimeout(() => setShowSaved(false), 1600);
    return () => window.clearTimeout(timeout);
  }, [showSaved]);

  useEffect(() => {
    if (invitesName) nameRef.current?.focus({preventScroll: true});
  }, [invitesName]);

  const trimmedName = name.replace(/\s+/g, ' ').trim();
  const hasNameChange = trimmedName !== user.name;
  const isBusy = pending !== null;

  const handleSaveName = async (event: FormEvent) => {
    event.preventDefault();
    if (!hasNameChange) return;
    if (!normalizeName(name)) {
      setError(`Enter your name (up to ${MAX_NAME_LENGTH} characters).`);
      nameRef.current?.focus();
      return;
    }
    setError(null);
    setPending('save');
    try {
      const updated = await auth.updateName(name);
      setName(updated.name);
      nameRef.current?.blur();
      if (invitesName) {
        // New account finished setting up: the sheet slides away, then "All set".
        onClose();
        onShowMessage('All set', 'success');
        return;
      }
      setShowSaved(true);
    } catch (caught) {
      setError(userMessage(caught));
    } finally {
      setPending(null);
    }
  };

  const handleDeleteAccount = async () => {
    setError(null);
    setPending('delete');
    try {
      await auth.deleteAccount();
      onClose();
      onShowMessage('Account deleted', 'success');
    } catch (caught) {
      setError(userMessage(caught));
      setPending(null);
    }
  };

  const handleSignOut = async () => {
    setPending('sign-out');
    try {
      await auth.signOut();
      onClose();
      onShowMessage('Signed out');
    } catch (caught) {
      setError(userMessage(caught));
      setPending(null);
    }
  };

  if (isViewingBookings) {
    return (
      <MyBookingsView
        titleId={PROFILE_TITLE_ID}
        onBack={() => {
          setIsViewingBookings(false);
          // Return focus to the row that opened the list.
          window.requestAnimationFrame(() =>
            bookingsButtonRef.current?.focus({preventScroll: true}),
          );
        }}
      />
    );
  }

  if (isConfirmingDelete) {
    return (
      <DeleteAccountConfirm
        email={user.email}
        error={error}
        isBusy={isBusy}
        isDeleting={pending === 'delete'}
        onConfirm={handleDeleteAccount}
        onCancel={() => {
          setIsConfirmingDelete(false);
          setError(null);
        }}
      />
    );
  }

  return (
    <div className="animate-fade-up pt-4">
      {invitesName ? (
        <p
          role="status"
          className="mb-4 flex items-center gap-2 rounded-2xl bg-brand/[0.08] px-3.5 py-3 text-[13.5px] font-medium text-brand"
        >
          <CircleCheck
            className="h-[18px] w-[18px] shrink-0"
            strokeWidth={2.2}
            aria-hidden="true"
          />
          Your account is ready. Welcome to Tricity Auto!
        </p>
      ) : null}
      <div className="flex items-center gap-3.5">
        <span
          aria-hidden="true"
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand text-[19px] font-semibold text-white"
        >
          {initialsFor(user.name, user.email) || '?'}
        </span>
        <div className="min-w-0">
          <h2
            id={PROFILE_TITLE_ID}
            className="truncate text-[20px] font-semibold tracking-[-0.02em] text-ink-primary"
          >
            {user.name || 'Your profile'}
          </h2>
          <p className="truncate text-[13.5px] text-ink-secondary">
            {user.provider === 'google' ? 'Signed in with Google' : 'Signed in with email'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSaveName} noValidate className="mt-6">
        <FieldLabel htmlFor="profile-name">Name</FieldLabel>
        <div className="mt-1.5 flex gap-2">
          <input
            id="profile-name"
            ref={nameRef}
            name="name"
            autoComplete="name"
            autoCapitalize="words"
            placeholder="Add your name"
            maxLength={MAX_NAME_LENGTH + 10}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError(null);
            }}
            disabled={isBusy}
            aria-invalid={error ? true : undefined}
            aria-describedby={PROFILE_ERROR_ID}
            className={fieldClass(error !== null, 'min-w-0 flex-1 px-4')}
          />
          {showSaved && !hasNameChange ? (
            <span
              role="status"
              className="animate-fade-in flex h-[52px] shrink-0 items-center gap-1.5 px-2 text-[14px] font-semibold text-brand"
            >
              <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />
              Saved
            </span>
          ) : null}
          {hasNameChange ? (
            <button
              type="submit"
              disabled={isBusy}
              className="animate-fade-in flex h-[52px] shrink-0 items-center justify-center rounded-2xl bg-ink-primary px-4 text-[14px] font-semibold text-white transition-all duration-150 active:scale-[0.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/30"
            >
              {pending === 'save' ? <Spinner className="h-4 w-4" label="Saving" /> : 'Save'}
            </button>
          ) : null}
        </div>
        {invitesName && !user.name ? (
          <p className="mt-2 text-[12.5px] leading-relaxed text-ink-secondary">
            Add your name so the dealer knows who's coming for the test drive.
          </p>
        ) : null}
        <FormError id={PROFILE_ERROR_ID} message={error} spacing="mt-2" />
      </form>

      <div className="mt-4">
        <p className="text-[13px] font-semibold text-ink-primary">Email</p>
        <p className="mt-1.5 flex h-[52px] items-center gap-2 rounded-2xl bg-surface-pill px-4 text-[15px] text-ink-primary">
          <Mail
            className="h-4 w-4 shrink-0 text-ink-secondary"
            strokeWidth={2}
            aria-hidden="true"
          />
          <span className="truncate">{user.email}</span>
        </p>
      </div>

      <button
        ref={bookingsButtonRef}
        type="button"
        onClick={() => {
          setError(null);
          setIsViewingBookings(true);
        }}
        disabled={isBusy}
        className="mt-6 flex h-[56px] w-full items-center gap-3 rounded-2xl border border-border-subtle bg-white px-4 text-left transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
      >
        <CalendarDays
          className="h-[18px] w-[18px] shrink-0 text-ink-secondary"
          strokeWidth={2}
          aria-hidden="true"
        />
        <span className="flex-1 text-[15px] font-semibold text-ink-primary">My bookings</span>
        <ChevronRight
          className="h-[18px] w-[18px] shrink-0 text-ink-secondary"
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        onClick={handleSignOut}
        disabled={isBusy}
        className="mt-3 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-white text-[15px] font-semibold text-danger transition-all duration-150 hover:border-danger/40 hover:bg-danger/[0.04] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/30"
      >
        {pending === 'sign-out' ? (
          <Spinner />
        ) : (
          <LogOut className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
        )}
        Sign out
      </button>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setIsConfirmingDelete(true);
        }}
        disabled={isBusy}
        className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-semibold text-ink-secondary transition-colors hover:text-danger disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/30"
      >
        <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        Delete account
      </button>
    </div>
  );
}
