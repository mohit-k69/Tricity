import {supabase} from '../lib/supabase';
import {createBookingService} from '../services/bookingService';

// Every call uses the signed-in user's session; RLS and the database's
// booking rules check it again on the server (see bookingService.ts).
const service = createBookingService(supabase);

/** The signed-in user's bookings, newest first (RLS returns only their own rows). */
export const fetchMyBookings = service.fetchMyBookings;
/** Books a test drive for the signed-in user and returns the created row. */
export const createBooking = service.createBooking;
/** Reschedules (preferred_date / showroom_city) or changes the status of a booking. */
export const updateBooking = service.updateBooking;
/** Moves a confirmed booking to a new date and showroom. */
export const rescheduleBooking = service.rescheduleBooking;
/** Cancels a confirmed booking, keeping the record. */
export const cancelBooking = service.cancelBooking;
/** Permanently removes a booking (to keep a record, cancel it instead). */
export const deleteBooking = service.deleteBooking;
/** Whether a car can be test driven on a day (no one else's booking is revealed). */
export const checkTestDriveAvailability = service.checkAvailability;
