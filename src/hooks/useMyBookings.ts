import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {fetchCarSummaries} from '../api/cars';
import {createBooking, deleteBooking, fetchMyBookings, updateBooking} from '../api/bookings';
import {queryKeys} from '../lib/queryKeys';
import type {BookingUpdates, NewBooking} from '../types/booking';

/** The signed-in user's bookings plus the car each one is for. */
export function useMyBookings(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.myBookings(userId),
    enabled: userId !== null,
    queryFn: async () => {
      const bookings = await fetchMyBookings();
      const cars = await fetchCarSummaries(bookings.map((booking) => booking.car_id));
      return {bookings, cars};
    },
  });
}

export function useBookingMutations(userId: string | null) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({queryKey: queryKeys.myBookings(userId)});

  const create = useMutation({
    mutationFn: (booking: NewBooking) => createBooking(booking),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: ({bookingId, updates}: {bookingId: string; updates: BookingUpdates}) =>
      updateBooking(bookingId, updates),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (bookingId: string) => deleteBooking(bookingId),
    onSuccess: refresh,
  });

  return {create, update, remove};
}
