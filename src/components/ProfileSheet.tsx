import {ArrowLeft, Check, CircleCheck, Eye, EyeOff, Loader2, LogOut, Mail, Trash2} from 'lucide-react';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import type {AuthState} from '../context/AuthContext';
import {AuthError, type AuthResult} from '../types/auth';
import {
  initialsFor,
  isValidEmail,
  MAX_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  normalizeName,
  validatePassword,
} from '../utils/authValidation';
import {BottomSheet} from './BottomSheet';

type ShowMessage = (text: string, tone?: 'success') => void;

interface ProfileSheetProps {
  isOpen: boolean;
  onClose: () => void;
  auth: AuthState;
  onShowMessage: ShowMessage;
}

const TITLE_ID = 'profile-sheet-title';

function messageFor(error: unknown): string {
  return error instanceof AuthError
    ? error.message
    : 'Something went wrong. Please try again.';
}

/**
 * Profile entry point. Guests sign in or sign up in one flow (Google, or
 * email then password); signed-in users see their name, email and sign out.
 */
export function ProfileSheet({isOpen, onClose, auth, onShowMessage}: ProfileSheetProps) {
  // Set right after an email sign-up so the profile view invites a name.
  const [justCreatedAccount, setJustCreatedAccount] = useState(false);

  useEffect(() => {
    if (isOpen) setJustCreatedAccount(false);
  }, [isOpen]);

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
    <BottomSheet isOpen={isOpen} onClose={onClose} labelledBy={TITLE_ID}>
      {auth.user ? (
        <SignedInView
          key={auth.user.id}
          auth={auth}
          invitesName={justCreatedAccount}
          onClose={onClose}
          onShowMessage={onShowMessage}
        />
      ) : (
        <GuestView key={isOpen ? 'open' : 'closed'} auth={auth} onAuthenticated={handleAuthenticated} />
      )}
    </BottomSheet>
  );
}

/* ---------------------------------- Guest --------------------------------- */

function GuestView({
  auth,
  onAuthenticated,
}: {
  auth: AuthState;
  onAuthenticated: (result: AuthResult) => void;
}) {
  const [step, setStep] = useState<'email' | 'password'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<'google' | 'email' | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // Focus follows the step, but not on first open: popping the keyboard
  // straight away would hide the Google option before they've chosen.
  const isFirstStepRenderRef = useRef(true);
  useEffect(() => {
    if (isFirstStepRenderRef.current) {
      isFirstStepRenderRef.current = false;
      return;
    }
    (step === 'password' ? passwordRef : emailRef).current?.focus({preventScroll: true});
  }, [step]);

  const isBusy = pending !== null;

  const handleGoogle = async () => {
    setError(null);
    setPending('google');
    try {
      onAuthenticated(await auth.continueWithGoogle());
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setPending(null);
    }
  };

  const handleEmailSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!isValidEmail(email)) {
      setError('Enter a valid email address, like name@example.com.');
      emailRef.current?.focus();
      return;
    }
    setError(null);
    setEmail(normalizeEmail(email));
    setStep('password');
  };

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = validatePassword(password);
    if (problem) {
      setError(problem);
      passwordRef.current?.focus();
      return;
    }
    setError(null);
    setPending('email');
    try {
      onAuthenticated(await auth.signInOrSignUp(email, password));
    } catch (caught) {
      setError(messageFor(caught));
      if (caught instanceof AuthError && caught.code === 'wrong-password') {
        setPassword('');
      }
      passwordRef.current?.focus();
    } finally {
      setPending(null);
    }
  };

  if (step === 'password') {
    return (
      <form onSubmit={handlePasswordSubmit} noValidate className="animate-fade-up pt-3">
        <button
          type="button"
          onClick={() => {
            setStep('email');
            setPassword('');
            setError(null);
          }}
          disabled={isBusy}
          className="-ml-2 flex min-h-[44px] items-center gap-1.5 rounded-full px-2 text-[13.5px] font-medium text-ink-secondary transition-colors hover:text-ink-primary disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          Use a different email
        </button>

        <h2 id={TITLE_ID} className="mt-1 text-[22px] font-semibold tracking-[-0.02em] text-ink-primary">
          Enter your password
        </h2>
        <p className="mt-1 flex items-center gap-1.5 text-[14px] text-ink-secondary">
          <Mail className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="truncate">{email}</span>
        </p>

        {/* Hidden username keeps password managers pairing the right email. */}
        <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />

        <label htmlFor="profile-password" className="mt-5 block text-[13px] font-semibold text-ink-primary">
          Password
        </label>
        <div className="relative mt-1.5">
          <input
            id="profile-password"
            ref={passwordRef}
            name="password"
            type={isPasswordVisible ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={isBusy}
            aria-invalid={error ? true : undefined}
            aria-describedby="profile-password-help profile-auth-error"
            className={`h-[52px] w-full rounded-2xl border bg-white pl-4 pr-12 text-[16px] text-ink-primary outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-secondary focus:border-ink-primary focus:shadow-[0_0_0_3px_rgb(34_34_34/0.08)] disabled:opacity-60 ${
              error ? 'border-[#c13515]' : 'border-border-subtle'
            }`}
          />
          <button
            type="button"
            onClick={() => setIsPasswordVisible((visible) => !visible)}
            aria-label={isPasswordVisible ? 'Hide password' : 'Show password'}
            aria-pressed={isPasswordVisible}
            className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-ink-secondary transition-colors hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
          >
            {isPasswordVisible ? (
              <EyeOff className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Eye className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
            )}
          </button>
        </div>
        <p id="profile-password-help" className="mt-2 text-[12.5px] leading-relaxed text-ink-secondary">
          New to Tricity Auto? We'll create your account with this password
          (at least {MIN_PASSWORD_LENGTH} characters).
        </p>

        <ErrorText message={error} />

        <PrimaryButton isBusy={pending === 'email'} disabled={isBusy}>
          Continue
        </PrimaryButton>
      </form>
    );
  }

  return (
    <div className="pt-3">
      <h2 id={TITLE_ID} className="text-[22px] font-semibold tracking-[-0.02em] text-ink-primary">
        Sign in or sign up
      </h2>
      <p className="mt-1 text-[14px] leading-relaxed text-ink-secondary">
        Book test drives and keep your details in one place.
      </p>

      <button
        type="button"
        onClick={handleGoogle}
        disabled={isBusy}
        className="mt-5 flex h-[52px] w-full items-center justify-center gap-3 rounded-2xl border border-border-subtle bg-white text-[15px] font-semibold text-ink-primary transition-all duration-150 hover:border-[#b0b0b0] hover:bg-[#fafafa] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
      >
        {pending === 'google' ? (
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        ) : (
          <GoogleLogo />
        )}
        Continue with Google
      </button>

      <div className="my-5 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-border-hairline" />
        <span className="text-[12.5px] font-medium text-ink-secondary">or</span>
        <span className="h-px flex-1 bg-border-hairline" />
      </div>

      <form onSubmit={handleEmailSubmit} noValidate>
        <label htmlFor="profile-email" className="block text-[13px] font-semibold text-ink-primary">
          Email
        </label>
        <input
          id="profile-email"
          ref={emailRef}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="name@example.com"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (error) setError(null);
          }}
          disabled={isBusy}
          aria-invalid={error ? true : undefined}
          aria-describedby="profile-auth-error"
          className={`mt-1.5 h-[52px] w-full rounded-2xl border bg-white px-4 text-[16px] text-ink-primary outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-secondary/80 focus:border-ink-primary focus:shadow-[0_0_0_3px_rgb(34_34_34/0.08)] disabled:opacity-60 ${
            error ? 'border-[#c13515]' : 'border-border-subtle'
          }`}
        />

        <ErrorText message={error} />

        <PrimaryButton isBusy={false} disabled={isBusy || email.trim().length === 0}>
          Continue with email
        </PrimaryButton>
      </form>

      <p className="mt-4 text-center text-[12px] leading-relaxed text-ink-secondary">
        One step for both: we sign you in if you have an account, or create one if you don't.
      </p>
    </div>
  );
}

/* -------------------------------- Signed in ------------------------------- */

function SignedInView({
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
  const nameRef = useRef<HTMLInputElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);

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
      setError(messageFor(caught));
    } finally {
      setPending(null);
    }
  };

  // The safe choice gets focus when the confirmation appears.
  useEffect(() => {
    if (isConfirmingDelete) cancelDeleteRef.current?.focus({preventScroll: true});
  }, [isConfirmingDelete]);

  const handleDeleteAccount = async () => {
    setError(null);
    setPending('delete');
    try {
      await auth.deleteAccount();
      onClose();
      onShowMessage('Account deleted', 'success');
    } catch (caught) {
      setError(messageFor(caught));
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
      setError(messageFor(caught));
      setPending(null);
    }
  };

  if (isConfirmingDelete) {
    return (
      <div className="animate-fade-up pt-4">
        <span
          aria-hidden="true"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-[#c13515]/10 text-[#c13515]"
        >
          <Trash2 className="h-[22px] w-[22px]" strokeWidth={2} />
        </span>
        <h2 id={TITLE_ID} className="mt-4 text-[22px] font-semibold tracking-[-0.02em] text-ink-primary">
          Delete your account?
        </h2>
        <p className="mt-1.5 text-[14px] leading-relaxed text-ink-secondary">
          This permanently deletes your account and your test-drive bookings
          for <span className="font-semibold text-ink-primary">{user.email}</span>.
          This can't be undone.
        </p>

        <ErrorText message={error} />

        <button
          type="button"
          onClick={handleDeleteAccount}
          disabled={isBusy}
          className="mt-5 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#c13515] text-[15px] font-semibold text-white transition-all duration-150 hover:bg-[#c13515]/90 active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c13515]/40 focus-visible:ring-offset-2"
        >
          {pending === 'delete' ? (
            <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
          ) : null}
          Yes, delete my account
        </button>
        <button
          ref={cancelDeleteRef}
          type="button"
          onClick={() => {
            setIsConfirmingDelete(false);
            setError(null);
          }}
          disabled={isBusy}
          className="mt-3 flex h-[52px] w-full items-center justify-center rounded-2xl border border-border-subtle bg-white text-[15px] font-semibold text-ink-primary transition-all duration-150 hover:border-[#b0b0b0] hover:bg-[#fafafa] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="animate-fade-up pt-4">
      {invitesName ? (
        <p
          role="status"
          className="mb-4 flex items-center gap-2 rounded-2xl bg-brand/[0.08] px-3.5 py-3 text-[13.5px] font-medium text-brand"
        >
          <CircleCheck className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} aria-hidden="true" />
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
          <h2 id={TITLE_ID} className="truncate text-[20px] font-semibold tracking-[-0.02em] text-ink-primary">
            {user.name || 'Your profile'}
          </h2>
          <p className="truncate text-[13.5px] text-ink-secondary">
            {user.provider === 'google' ? 'Signed in with Google' : 'Signed in with email'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSaveName} noValidate className="mt-6">
        <label htmlFor="profile-name" className="block text-[13px] font-semibold text-ink-primary">
          Name
        </label>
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
            aria-describedby="profile-auth-error"
            className={`h-[52px] min-w-0 flex-1 rounded-2xl border bg-white px-4 text-[16px] text-ink-primary outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-secondary/80 focus:border-ink-primary focus:shadow-[0_0_0_3px_rgb(34_34_34/0.08)] disabled:opacity-60 ${
              error ? 'border-[#c13515]' : 'border-border-subtle'
            }`}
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
              {pending === 'save' ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Saving" /> : 'Save'}
            </button>
          ) : null}
        </div>
        {invitesName && !user.name ? (
          <p className="mt-2 text-[12.5px] leading-relaxed text-ink-secondary">
            Add your name so the dealer knows who's coming for the test drive.
          </p>
        ) : null}
        <ErrorText message={error} />
      </form>

      <div className="mt-4">
        <p className="text-[13px] font-semibold text-ink-primary">Email</p>
        <p className="mt-1.5 flex h-[52px] items-center gap-2 rounded-2xl bg-surface-pill px-4 text-[15px] text-ink-primary">
          <Mail className="h-4 w-4 shrink-0 text-ink-secondary" strokeWidth={2} aria-hidden="true" />
          <span className="truncate">{user.email}</span>
        </p>
      </div>

      <button
        type="button"
        onClick={handleSignOut}
        disabled={isBusy}
        className="mt-6 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-white text-[15px] font-semibold text-[#c13515] transition-all duration-150 hover:border-[#c13515]/40 hover:bg-[#c13515]/[0.04] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c13515]/30"
      >
        {pending === 'sign-out' ? (
          <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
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
        className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-semibold text-ink-secondary transition-colors hover:text-[#c13515] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c13515]/30"
      >
        <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        Delete account
      </button>
    </div>
  );
}

/* --------------------------------- Shared --------------------------------- */

function ErrorText({message}: {message: string | null}) {
  return (
    <p
      id="profile-auth-error"
      role="alert"
      className={`text-[13px] font-medium text-[#c13515] ${message ? 'mt-2' : 'sr-only'}`}
    >
      {message ?? ''}
    </p>
  );
}

function PrimaryButton({
  isBusy,
  disabled,
  children,
}: {
  isBusy: boolean;
  disabled: boolean;
  children: string;
}) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-brand text-[15px] font-semibold text-white transition-all duration-150 hover:bg-brand/90 active:scale-[0.99] disabled:bg-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2"
    >
      {isBusy ? <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
