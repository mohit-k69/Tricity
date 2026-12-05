import {Eye, EyeOff, LockKeyhole, UserRound} from 'lucide-react';
import {useId, useRef, useState, type FormEvent} from 'react';
import type {AuthState} from '../../context/AuthContext';
import {userMessage} from '../../types/errors';
import {PrimaryButton} from '../ui/Button';
import {FieldLabel, FormError} from '../ui/Form';
import {fieldClass} from '../ui/styles';

/**
 * Compact sign-in inside the conversation, for booking requests from guests.
 * The account's email is already known (`email`) and shown read-only, so
 * the customer types only their password. Only when this device knows no
 * account (or the customer says it isn't theirs) is an email field shown:
 * an email is never guessed.
 *
 * A separate form, never the chat composer: the password stays in this
 * component's state, goes only to Supabase Auth (signInWithPassword), and is
 * cleared after every attempt. It is never added to the conversation, the
 * chat history, browser storage or anything sent to Rizz.
 */
export function ChatSignInCard({
  auth,
  email,
  reason,
  onSignedIn,
  onDismiss,
}: {
  auth: Pick<AuthState, 'signIn'>;
  /** The account email this device knows, or null. */
  email: string | null;
  /** e.g. "Sign in to see and change your test drives." */
  reason: string;
  onSignedIn: () => void;
  onDismiss: () => void;
}) {
  const id = useId();
  // Typed only when no account email is known on this device.
  const [typedEmail, setTypedEmail] = useState<string | null>(email ? null : '');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const emailId = `${id}-email`;
  const passwordId = `${id}-password`;
  const errorId = `${id}-error`;
  const accountEmail = typedEmail ?? email ?? '';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    setError(null);
    setIsBusy(true);
    try {
      await auth.signIn(accountEmail, password);
      onSignedIn();
    } catch (caught) {
      setError(userMessage(caught));
      passwordRef.current?.focus();
    } finally {
      // Never keep the password once it has been used, right or wrong.
      setPassword('');
      setIsBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      autoComplete="on"
      aria-labelledby={`${id}-title`}
      className="rounded-2xl border border-border-hairline bg-white p-3.5"
    >
      <p
        id={`${id}-title`}
        className="flex items-center gap-1.5 text-[14.5px] font-semibold text-ink-primary"
      >
        <LockKeyhole className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
        Sign in to continue
      </p>
      <p className="mt-0.5 text-[13px] leading-relaxed text-ink-secondary">{reason}</p>

      {typedEmail === null ? (
        <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-surface-pill/70 px-3 py-2">
          <UserRound
            className="h-4 w-4 shrink-0 text-ink-secondary"
            strokeWidth={2}
            aria-hidden="true"
          />
          {/* Read-only, so password managers can still pair it with the password. */}
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="username"
            value={accountEmail}
            readOnly
            aria-label="Account email"
            className="min-w-0 flex-1 truncate bg-transparent text-[14px] font-medium text-ink-primary outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setTypedEmail('');
              setError(null);
            }}
            disabled={isBusy}
            className="shrink-0 text-[12.5px] font-semibold text-ink-secondary underline underline-offset-2 hover:text-ink-primary disabled:opacity-60"
          >
            Not you?
          </button>
        </div>
      ) : (
        <>
          <FieldLabel htmlFor={emailId} className="mt-3">
            Email
          </FieldLabel>
          <input
            id={emailId}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@example.com"
            value={typedEmail}
            onChange={(event) => setTypedEmail(event.target.value)}
            disabled={isBusy}
            aria-describedby={errorId}
            className={`mt-1.5 ${fieldClass(error !== null)}`}
          />
        </>
      )}

      <FieldLabel htmlFor={passwordId} className="mt-3">
        Password
      </FieldLabel>
      <div className="relative mt-1.5">
        <input
          id={passwordId}
          ref={passwordRef}
          name="password"
          type={isPasswordVisible ? 'text' : 'password'}
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={isBusy}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className={fieldClass(error !== null, 'w-full pl-4 pr-12')}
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

      <FormError id={errorId} message={error} spacing="mt-2" />

      <PrimaryButton
        isBusy={isBusy}
        disabled={accountEmail.trim() === '' || password === ''}
        className="mt-3.5"
      >
        Continue
      </PrimaryButton>
      <button
        type="button"
        onClick={onDismiss}
        disabled={isBusy}
        className="mt-1.5 flex h-10 w-full items-center justify-center rounded-2xl text-[13.5px] font-semibold text-ink-secondary transition-colors hover:text-ink-primary disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
      >
        Not now
      </button>
    </form>
  );
}
