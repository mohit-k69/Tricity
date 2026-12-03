import {supabase} from '../lib/supabase';
import {createChatService} from '../services/chatService';
import {fetchCarsByIds} from './cars';

const service = createChatService({
  endpoint: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`,
  publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  // The live session (refreshed by supabase-js if needed), so the assistant knows who is asking.
  getAccessToken: async () => {
    const {data} = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  },
  lookupCars: fetchCarsByIds,
});

/** Asks Rizz AI (Supabase Edge Function `chat`) a question with recent context. */
export const sendChatMessage = service.sendMessage;
