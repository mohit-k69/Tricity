import type {Booking} from '../../types/booking';
import type {ConfirmationKind} from '../booking/BookingConfirmation';

/** What a booking panel ended with: a receipt for a saved change, or a short note. */
export type PanelResult =
  {kind: ConfirmationKind; booking: Booking; carName: string} | {kind: 'note'; text: string};

/** Done-callback shared by the booking panel's steps. */
export type Finish = (result: PanelResult) => void;
