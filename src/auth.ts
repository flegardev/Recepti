import { AuthClient } from "@supabase/auth-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = new AuthClient({
  url: url + "/auth/v1",
  headers: { apikey },
  storageKey: "nana-auth",
  flowType: "pkce",
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: false,
});
export async function signin(email?: string) {
  const redirectTo = location.origin + "/";
  const { error } = email
    ? await client.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
      })
    : await client.signInWithOAuth({
        provider: "google",
        options: { redirectTo, queryParams: { prompt: "select_account" } },
      });
  if (error) throw error;
}
export async function logout() {
  const { error } = await client.signOut({ scope: "local" });
  if (error) throw error;
}
export async function headers() {
  const {
    data: { session },
  } = await client.getSession();
  if (!session) throw Error();
  return { apikey, Authorization: "Bearer " + session.access_token };
}
export async function owner() {
  const {
    data: { session },
  } = await client.getSession();
  if (!session) return { email: "" };
  const res = await fetch(url + "/rest/v1/rpc/can_manage_photos", {
    method: "POST",
    headers: { ...(await headers()), "Content-Type": "application/json" },
    body: "{}",
  });
  if (!res.ok) throw Error();
  if ((await res.json()) === true) return { email: session.user.email || "" };
  await logout();
  return { email: "", denied: true };
}

export async function finish(code: string, flowId?: string) {
  const { error } = await client.exchangeCodeForSession(
    code,
    flowId ? { flowId } : undefined,
  );
  if (error) throw error;
  return owner();
}
