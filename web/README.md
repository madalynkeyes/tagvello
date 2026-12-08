# Web

The Tagvello website: React + Vite, Geist type, no UI library. Design rules live in [`../DESIGN.md`](../DESIGN.md); product facts in [`../PRODUCT.md`](../PRODUCT.md).

## Run it

```bash
cd web
npm install
cp .env.example .env.local   # fill in the three values, or leave empty for sample data
npm run dev                  # http://localhost:5173
```

| Variable | Where it comes from |
|---|---|
| `VITE_API_URL` | `ApiUrl` output of `sam deploy` |
| `VITE_COGNITO_DOMAIN` | `CognitoDomain` output |
| `VITE_COGNITO_CLIENT_ID` | `UserPoolClientId` output |

With no `VITE_API_URL`, search returns labeled sample results. With no Cognito values, "Sign in" goes to the demo.

## Pages

| Route | What it is |
|---|---|
| `/` | Landing page: phone hero, fanned product cards, live Smith's search. Also finishes Google sign-in (`/?code=...`). |
| `/dashboard` | Best deal, savings tracker, product photo grid, alerts summary. The header search adds products. Needs sign-in. |
| `/product/:id` | Big product photo, store picker, target price, price history step chart and 30-day range. |
| `/alerts` | Every price alert, turn them off. |
| `/profile` | Account card, pause all emails, export CSV, delete account. Backend endpoints: see `docs/profile-backend.md`. |
| `/demo`, `/demo/product/:id`, `/demo/alerts` | The same screens on labeled sample data, no sign-in. |

## Sign-in

Google sign-in uses the Cognito hosted UI with the OAuth code flow and PKCE (`src/lib/auth.js`). Cognito sends people back to `WebOrigin/` (the `CallbackURLs` in `backend/template.yaml`), and the API gets the **ID token** in the `Authorization` header, because `auth.py` reads its `email` claim.

The Cognito app client must have **no client secret** for a browser app.

## Deploy (S3 + CloudFront)

1. `npm run build` puts the site in `web/dist/`.
2. Create a private S3 bucket and a CloudFront distribution with Origin Access Control pointing at it.
3. In CloudFront, add custom error responses for 403 and 404 that return `/index.html` with status 200, so routes like `/watchlist` work on refresh.
4. `aws s3 sync dist/ s3://YOUR-BUCKET --delete`, then invalidate `/*` in CloudFront.
5. Redeploy the backend with `WebOrigin` set to the CloudFront URL, so CORS and the Cognito callback URL match.

## Before the demo

- The logo lives in `src/components/Logo.jsx` (SVG) and `public/favicon.svg`.
- Landing-page charts use sample data on purpose (they're labeled). Product pages use real recorded prices once signed in.
