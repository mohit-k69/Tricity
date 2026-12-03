import {QueryClient} from '@tanstack/react-query';

/**
 * Shared cache for server data. Inventory changes in Supabase (new cars, new
 * prices, reserved / sold) show up on reload, or when the tab regains focus
 * once the data is 30 seconds old.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
    },
  },
});
