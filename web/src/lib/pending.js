import { authConfigured, getSession, signIn } from "./auth";

// A product someone chose to track before signing in. The dashboard adds it once they're back.
export const PENDING_KEY = "tagvello.pendingTrack";

export function startTracking(navigate, krogerId) {
  if (krogerId) sessionStorage.setItem(PENDING_KEY, krogerId);
  if (getSession()) navigate("/dashboard");
  else if (authConfigured) signIn("/dashboard");
  else navigate("/demo");
}
