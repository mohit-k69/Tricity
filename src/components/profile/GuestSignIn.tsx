import {Eye, EyeOff, Mail} from 'lucide-react';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import type {AuthState} from '../../context/AuthContext';
import {AuthError, type AuthResult} from '../../types/auth';
import {userMessage} from '../../types/errors';
import {
  isValidEmail,
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  validatePassword,
} from '../../utils/authValidation';
import {BackLink, PrimaryButton} from '../ui/Button';
import {FieldLabel, FormError} from '../ui/Form';
import {fieldClass} from '../ui/styles';
import {PROFILE_ERROR_ID, PROFILE_TITLE_ID} from './profileShared';

/** Sign in or sign up in one flow: email first, then password. */
export function GuestSignIn({
  auth,
  onAuthenticated,
}: {
  auth: AuthState;
  onAuthenticated: (result: AuthResult) => void;
}) {
  const [step, setStep] = useState<'email' | 'password'>('email');
  const [email, setEmail] = useState(auth.knownEmail ?? '');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<'email' | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // Focus follows the step (the sheet itself focuses the email field on open).
  const isFirstStepRenderRef = useRef(true);
  useEffect(() => {
    if (isFirstStepRenderRef.current) {
      isFirstStepRenderRef.current = false;
      return;
    }
    (step === 'password' ? passwordRef : emailRef).current?.focus({preventScroll: true});
  }, [step]);

  const isBusy = pending !== null;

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
      setError(userMessage(caught));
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
        <BackLink
          onClick={() => {
            setStep('email');
            setPassword('');
            setError(null);
          }}
          disabled={isBusy}
        >
          Use a different email
        </BackLink>

        <h2
          id={PROFILE_TITLE_ID}
          className="mt-1 text-[22px] font-semibold tracking-[-0.02em] text-ink-primary"
        >
          Enter your password
        </h2>
        <p className="mt-1 flex items-center gap-1.5 text-[14px] text-ink-secondary">
          <Mail className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="truncate">{email}</span>
        </p>

        {/* Hidden username keeps password managers pairing the right email. */}
        <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />

        <FieldLabel htmlFor="profile-password" className="mt-5">
          Password
        </FieldLabel>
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
            aria-describedby={`profile-password-help ${PROFILE_ERROR_ID}`}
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
        <p
          id="profile-password-help"
          className="mt-2 text-[12.5px] leading-relaxed text-ink-secondary"
        >
          New to Tricity Auto? We'll create your account with this password (at least{' '}
          {MIN_PASSWORD_LENGTH} characters).
        </p>

        <FormError id={PROFILE_ERROR_ID} message={error} spacing="mt-2" />

        <PrimaryButton isBusy={pending === 'email'} disabled={isBusy} className="mt-4">
          Continue
        </PrimaryButton>
      </form>
    );
  }

  return (
    <div className="pt-3">
      <h2
        id={PROFILE_TITLE_ID}
        className="text-[22px] font-semibold tracking-[-0.02em] text-ink-primary"
      >
        Sign in or sign up
      </h2>
      <p className="mt-1 text-[14px] leading-relaxed text-ink-secondary">
        Book test drives and keep your details in one place.
      </p>

      <form onSubmit={handleEmailSubmit} noValidate className="mt-5">
        <FieldLabel htmlFor="profile-email">Email</FieldLabel>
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
          aria-describedby={PROFILE_ERROR_ID}
          className={`mt-1.5 ${fieldClass(error !== null)}`}
        />

        <FormError id={PROFILE_ERROR_ID} message={error} spacing="mt-2" />

        <PrimaryButton disabled={isBusy || email.trim().length === 0} className="mt-4">
          Continue with email
        </PrimaryButton>
      </form>

      <p className="mt-4 text-center text-[12px] leading-relaxed text-ink-secondary">
        One step for both: we sign you in if you have an account, or create one if you don't.
      </p>
    </div>
  );
}
