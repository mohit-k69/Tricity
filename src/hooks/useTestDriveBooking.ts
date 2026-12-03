import {useCallback, useEffect, useState} from 'react';
import type {AuthState} from '../context/AuthContext';
import type {Car} from '../types/car';

/**
 * Pause between the login sheet closing and the booking sheet opening, so the
 * first sheet has slid away and dropped its history entry.
 */
const SHEET_HANDOFF_MS = 320;

/**
 * State for the "Book a test drive" sheet. Guests are asked to sign in first;
 * the car they picked is booked as soon as they have.
 */
export function useTestDriveBooking(auth: Pick<AuthState, 'user' | 'isLoginOpen' | 'requireAuth'>) {
  // Kept after closing so the sheet slides away with its content.
  const [car, setCar] = useState<Car | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  // A fresh form (empty fields) every time the sheet opens.
  const [formKey, setFormKey] = useState(0);
  // A car chosen while signed out: booked as soon as they finish signing in.
  const [carAwaitingSignIn, setCarAwaitingSignIn] = useState<Car | null>(null);

  const openFor = useCallback((next: Car) => {
    setCar(next);
    setFormKey((key) => key + 1);
    setIsOpen(true);
  }, []);

  const bookTestDrive = (next: Car) => {
    if (next.stock_status !== 'available') return;
    if (!auth.requireAuth()) {
      setCarAwaitingSignIn(next);
      return;
    }
    openFor(next);
  };

  // Closed the login sheet without signing in: forget the car.
  if (carAwaitingSignIn && !auth.isLoginOpen && !auth.user) {
    setCarAwaitingSignIn(null);
  }

  // Signed in: open the booking once the login sheet has slid away.
  useEffect(() => {
    if (!carAwaitingSignIn || auth.isLoginOpen || !auth.user) return;
    const awaiting = carAwaitingSignIn;
    const timeout = window.setTimeout(() => {
      setCarAwaitingSignIn(null);
      openFor(awaiting);
    }, SHEET_HANDOFF_MS);
    return () => window.clearTimeout(timeout);
  }, [carAwaitingSignIn, auth.isLoginOpen, auth.user, openFor]);

  // Signing out (or deleting the account) closes any open booking form.
  if (!auth.user && isOpen) {
    setIsOpen(false);
  }

  const close = useCallback(() => setIsOpen(false), []);

  return {car, isOpen, formKey, bookTestDrive, close};
}
