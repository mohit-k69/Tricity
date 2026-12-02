import {useCallback, useEffect, useState} from 'react';
import {authService, type AuthService} from '../services/authService';
import type {AuthResult, AuthUser} from '../types/auth';

export interface AuthState {
  user: AuthUser | null;
  /** False until the saved session has been checked on start-up. */
  isReady: boolean;
  continueWithEmail: (email: string, password: string) => Promise<AuthResult>;
  continueWithGoogle: () => Promise<AuthResult>;
  updateName: (name: string) => Promise<AuthUser>;
  signOut: () => Promise<void>;
}

export function useAuth(service: AuthService = authService): AuthState {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isActive = true;
    service
      .getCurrentUser()
      .then((current) => {
        if (isActive) setUser(current);
      })
      .catch(() => undefined)
      .finally(() => {
        if (isActive) setIsReady(true);
      });
    return () => {
      isActive = false;
    };
  }, [service]);

  const continueWithEmail = useCallback(
    async (email: string, password: string) => {
      const result = await service.continueWithEmail(email, password);
      setUser(result.user);
      return result;
    },
    [service],
  );

  const continueWithGoogle = useCallback(async () => {
    const result = await service.continueWithGoogle();
    setUser(result.user);
    return result;
  }, [service]);

  const updateName = useCallback(
    async (name: string) => {
      const updated = await service.updateName(name);
      setUser(updated);
      return updated;
    },
    [service],
  );

  const signOut = useCallback(async () => {
    await service.signOut();
    setUser(null);
  }, [service]);

  return {user, isReady, continueWithEmail, continueWithGoogle, updateName, signOut};
}
