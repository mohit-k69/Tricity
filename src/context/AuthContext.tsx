import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {supabase} from '../lib/supabase';
import {createAuthService, toAuthUser} from '../services/authService';
import type {AuthResult, AuthUser} from '../types/auth';
import {
  browserStorage,
  forgetAccountEmail,
  recallAccountEmail,
  rememberAccountEmail,
} from '../utils/accountEmail';
import {normalizeEmail} from '../utils/authValidation';

export interface AuthState {
  user: AuthUser | null;
  /** False until the saved session has been checked on start-up. */
  isReady: boolean;
  /** Signs in, or creates the account when the email is new. */
  signInOrSignUp: (email: string, password: string) => Promise<AuthResult>;
  /** Signs in an existing account only, with its email and password. */
  signIn: (email: string, password: string) => Promise<AuthResult>;
  /**
   * The account email this device knows: the signed-in user's, else the
   * last one that signed in here. Null when there is none (never invented).
   */
  knownEmail: string | null;
  updateName: (name: string) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  /** Permanently deletes the account (and its bookings) from the backend. */
  deleteAccount: () => Promise<void>;
  isLoginOpen: boolean;
  openLogin: () => void;
  closeLogin: () => void;
  /**
   * Gate for booking actions: true when signed in; otherwise opens the
   * login modal and returns false, e.g.
   * `if (!auth.requireAuth()) return;` in a "Book Test Drive" handler.
   */
  requireAuth: () => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

const service = createAuthService(supabase);
const storage = browserStorage();

export function AuthProvider({children}: {children: ReactNode}) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [rememberedEmail, setRememberedEmail] = useState(() => recallAccountEmail(storage));

  // Every signed-in account (Profile, the chat, a restored session) is remembered by email only.
  const userEmail = user?.email ? normalizeEmail(user.email) : '';
  if (userEmail && userEmail !== rememberedEmail) setRememberedEmail(userEmail);
  useEffect(() => {
    if (userEmail) rememberAccountEmail(storage, userEmail);
  }, [userEmail]);

  useEffect(() => {
    let isActive = true;

    // Restores the session after a refresh, then keeps it in sync (sign-in/out, token refresh, other tabs).
    supabase.auth
      .getSession()
      .then(({data}) => {
        if (isActive) setUser(data.session ? toAuthUser(data.session.user) : null);
      })
      .catch(() => undefined)
      .finally(() => {
        if (isActive) setIsReady(true);
      });

    // Keep this callback synchronous: awaiting Supabase calls inside it can deadlock the client.
    const {data: subscription} = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isActive) return;
      setUser(session ? toAuthUser(session.user) : null);
      setIsReady(true);
    });

    return () => {
      isActive = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const signInOrSignUp = useCallback(async (email: string, password: string) => {
    const result = await service.signInOrSignUp(email, password);
    setUser(result.user);
    return result;
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await service.signIn(email, password);
    setUser(result.user);
    return result;
  }, []);

  const updateName = useCallback(async (name: string) => {
    const updated = await service.updateName(name);
    setUser(updated);
    return updated;
  }, []);

  const signOut = useCallback(async () => {
    await service.signOut();
    setUser(null);
  }, []);

  const deleteAccount = useCallback(async () => {
    await service.deleteAccount();
    forgetAccountEmail(storage);
    setRememberedEmail(null);
    setUser(null);
  }, []);

  const openLogin = useCallback(() => setIsLoginOpen(true), []);
  const closeLogin = useCallback(() => setIsLoginOpen(false), []);

  const requireAuth = useCallback(() => {
    if (user) return true;
    setIsLoginOpen(true);
    return false;
  }, [user]);

  const knownEmail = userEmail || rememberedEmail;

  const value = useMemo<AuthState>(
    () => ({
      user,
      isReady,
      signInOrSignUp,
      signIn,
      knownEmail,
      updateName,
      signOut,
      deleteAccount,
      isLoginOpen,
      openLogin,
      closeLogin,
      requireAuth,
    }),
    [
      user,
      isReady,
      signInOrSignUp,
      signIn,
      knownEmail,
      updateName,
      signOut,
      deleteAccount,
      isLoginOpen,
      openLogin,
      closeLogin,
      requireAuth,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.');
  return context;
}
