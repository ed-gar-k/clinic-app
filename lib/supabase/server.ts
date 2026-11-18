import { io } from "next/cache";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

/** Supabase client for Server Components, Server Functions and Route Handlers. Create one per request. */
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase auth checks token expiry against Date.now(). With cacheComponents and partial
  // prefetching, cookies() can resolve during a prefetch prerender, so mark the IO boundary
  // here; otherwise Next.js reports "unstable value Date.now() while prerendering".
  await io();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components can't set cookies. The proxy refreshes the session instead.
        }
      },
    },
  });
}
