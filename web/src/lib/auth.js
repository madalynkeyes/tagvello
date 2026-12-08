// Google sign-in through the Cognito hosted UI (OAuth 2.0 code flow with PKCE).
// Config comes from web/.env.local: see web/README.md.

const DOMAIN = import.meta.env.VITE_COGNITO_DOMAIN?.replace(/\/$/, "");
const CLIENT_ID = import.meta.env.VITE_COGNITO_CLIENT_ID;
const REDIRECT = `${window.location.origin}/`; // must match CallbackURLs in template.yaml

const TOKENS_KEY = "tagvello.tokens";
const VERIFIER_KEY = "tagvello.pkce";
const NEXT_KEY = "tagvello.next";

export const authConfigured = Boolean(DOMAIN && CLIENT_ID);

function base64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function randomString() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

function decodeJwt(token) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload));
  } catch {
    return null;
  }
}

export function getSession() {
  try {
    const tokens = JSON.parse(localStorage.getItem(TOKENS_KEY));
    if (!tokens?.id_token) return null;
    const claims = decodeJwt(tokens.id_token);
    if (!claims || claims.exp * 1000 < Date.now() + 30_000) return null;
    return { idToken: tokens.id_token, email: claims.email, name: claims.name || claims.given_name || claims.email };
  } catch {
    return null;
  }
}

// Set while the browser is leaving for Cognito's logout page. Without it, a re-render
// or a 401 in that moment sees "no token" and starts a sign-in back to the same page.
let signingOut = false;

export async function signIn(next = "/dashboard") {
  if (signingOut) return;
  if (!authConfigured) throw new Error("Sign-in isn't set up yet. Add the Cognito settings to web/.env.local.");
  const verifier = randomString();
  const challenge = base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  sessionStorage.setItem(NEXT_KEY, next);
  const params = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    scope: "openid email profile",
    identity_provider: "Google",
    code_challenge_method: "S256",
    code_challenge: challenge,
  });
  window.location.assign(`${DOMAIN}/oauth2/authorize?${params}`);
}

// Called on "/" when Cognito sends the user back with ?code=...
export async function finishSignIn(code) {
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  if (!verifier) throw new Error("Your sign-in expired. Try signing in again.");
  const res = await fetch(`${DOMAIN}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CLIENT_ID,
      code,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
    }),
  });
  if (!res.ok) throw new Error("Google sign-in didn't finish. Try signing in again.");
  localStorage.setItem(TOKENS_KEY, JSON.stringify(await res.json()));
  sessionStorage.removeItem(VERIFIER_KEY);
  const next = sessionStorage.getItem(NEXT_KEY) || "/dashboard";
  sessionStorage.removeItem(NEXT_KEY);
  return next;
}

export function signOut() {
  signingOut = true;
  localStorage.removeItem(TOKENS_KEY);
  sessionStorage.removeItem(NEXT_KEY);
  if (authConfigured) {
    const params = new URLSearchParams({ client_id: CLIENT_ID, logout_uri: REDIRECT });
    window.location.assign(`${DOMAIN}/logout?${params}`);
  } else {
    window.location.assign("/");
  }
}
