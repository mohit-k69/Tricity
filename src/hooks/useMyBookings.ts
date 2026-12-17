import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {fetchCarSummaries, type CarSummary} from '../api/cars';
import {createBooking, deleteBooking, fetchMyBookings, updateBooking} from '../api/bookings';
import {pushNotification} from '../lib/notificationStore';
import {queryKeys} from '../lib/queryKeys';
import type {Booking, BookingUpdates, NewBooking} from '../types/booking';
import type {TestDriveNotificationKind} from '../types/notification';
import {bookingChangeKind, createBookingNotification} from '../utils/bookingNotifications';
import {carFullName} from '../utils/carFormat';

interface MyBookingsData {
  bookings: Booking[];
  cars: Map<string, CarSummary>;
}

/** The signed-in user's bookings plus the car each one is for. */
export function useMyBookings(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.myBookings(userId),
    enabled: userId !== null,
    queryFn: async (): Promise<MyBookingsData> => {
      const bookings = await fetchMyBookings();
      const cars = await fetchCarSummaries(bookings.map((booking) => booking.car_id));
      return {bookings, cars};
    },
  });
}

function notificationId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useBookingMutations(userId: string | null) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({queryKey: queryKeys.myBookings(userId)});
  const cached = () => queryClient.getQueryData<MyBookingsData>(queryKeys.myBookings(userId));
  const cachedBooking = (bookingId: string) =>
    cached()?.bookings.find((booking) => booking.booking_id === bookingId);

  /** Adds a notification for a booking change. Never fails the change itself. */
  const notify = async (kind: TestDriveNotificationKind, booking: Booking, previous?: Booking) => {
    if (userId === null) return;
    let car = cached()?.cars.get(booking.car_id);
    if (!car) {
      try {
        car = (await fetchCarSummaries([booking.car_id])).get(booking.car_id);
      } catch {
        car = undefined;
      }
    }
    pushNotification(
      userId,
      createBookingNotification({
        id: notificationId(),
        kind,
        booking,
        ...(previous ? {previous} : {}),
        vehicleName: car ? carFullName(car) : 'Your test drive',
        now: new Date(),
      }),
    );
  };

  const create = useMutation({
    mutationFn: (booking: NewBooking) => createBooking(booking),
    onSuccess: (booking) => {
      void notify('booked', booking);
      return refresh();
    },
  });
  const update = useMutation({
    mutationFn: ({bookingId, updates}: {bookingId: string; updates: BookingUpdates}) =>
      updateBooking(bookingId, updates),
    // The booking as it was, read before the change refreshes the cache.
    onMutate: ({bookingId}) => cachedBooking(bookingId),
    onSuccess: (booking, {updates}, previous) => {
      const kind = bookingChangeKind(previous, booking, updates);
      if (kind) void notify(kind, booking, previous);
      return refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (bookingId: string) => deleteBooking(bookingId),
    onMutate: (bookingId) => cachedBooking(bookingId),
    onSuccess: (_, __, previous) => {
      // Removing an already-cancelled booking is just tidying up, not a change to tell about.
      if (previous?.status === 'confirmed') void notify('cancelled', previous);
      return refresh();
    },
  });

  return {create, update, remove};
}
