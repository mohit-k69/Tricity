import {Eye, EyeOff, LockKeyhole} from 'lucide-react';
import {useId, useRef, useState, type FormEvent} from 'react';
import type {AuthState} from '../../context/AuthContext';
import {userMessage} from '../../types/errors';
import {PrimaryButton} from '../ui/Button';
import {FieldLabel, FormError} from '../ui/Form';
import {fieldClass} from '../ui/styles';

/**
 * Compact sign-in inside the conversation, for booking requests from guests.
 * A separate form, never the chat composer: the password stays in this
 * component's state, goes only to Supabase Auth (signInWithPassword), and is
 * cleared after every attempt. It is never added to the conversation, the
 * chat history or anything sent to Rizz.
 */
export function ChatSignInCard({
  auth,
  reason,
  onSignedIn,
  onDismiss,
}: {
  auth: Pick<AuthState, 'signIn'>;
  /** e.g. "Sign in to see and change your test drives." */
  reason: string;
  onSignedIn: () => void;
  onDismiss: () => void;
}) {
  const id = useId();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const emailId = `${id}-email`;
  const passwordId = `${id}-password`;
  const errorId = `${id}-error`;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    setError(null);
    setIsBusy(true);
    try {
      await auth.signIn(identifier, password);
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
        value={identifier}
        onChange={(event) => setIdentifier(event.target.value)}
        disabled={isBusy}
        aria-describedby={errorId}
        className={`mt-1.5 ${fieldClass(error !== null)}`}
      />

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
        disabled={identifier.trim() === '' || password === ''}
        className="mt-3.5"
      >
        Sign in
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
