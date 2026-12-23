import { supabase, isSupabaseConfigured } from "../lib/supabase";

/**
 * Returns an Authorization header when a Supabase session exists.
 * @returns {Promise<Record<string, string>>}
 */
export async function getAuthHeaders() {
  if (!isSupabaseConfigured) return {};

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    return {};
  }

  return { Authorization: `Bearer ${session.access_token}` };
}

/**
 * fetch() wrapper that attaches the current user's JWT.
 * @param {RequestInfo | URL} url
 * @param {RequestInit} [options]
 * @returns {Promise<Response>}
 */
export async function authFetch(url, options = {}) {
  const authHeaders = await getAuthHeaders();

  return fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      ...authHeaders,
    },
  });
}
