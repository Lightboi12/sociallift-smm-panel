# SocialLift™ SMM Panel — Cloudflare Pages starter

This is a Cloudflare Pages-compatible starter with a responsive purple/white SocialLift UI and a server-side Really Simple Social service-catalogue proxy.

## Important before launch
This is **not yet a production-ready SMM panel**. The original AppDeploy backend uses AppDeploy-specific database/auth services and has not been fully migrated. Wallet balances, payments/deposits, customer login, order submission/status updates, referrals, support tickets, admin permissions and reseller API are placeholders. Do not accept customer payments or expose provider order-creation actions until authentication, persistent storage, authorization, abuse protection and payment verification are implemented and tested.

## Deploy from GitHub to Cloudflare Pages
1. Upload the contents of this ZIP into the root of your GitHub repository `sociallift-smm-panel` (the files `index.html`, `style.css`, and `app.js` must be at the repository root).
2. In Cloudflare dashboard, open **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Choose the `sociallift-smm-panel` repository and authorize GitHub if prompted.
4. Build settings: **Framework preset: None**; **Build command: leave blank**; **Build output directory: /** (if Cloudflare rejects `/`, use `.`). Save and deploy.
5. Once deployed, open the Pages project → **Settings** → **Variables and Secrets** (sometimes shown as Settings → Environment variables).
6. Add a secret named `RSS_API_KEY` and paste your Really Simple Social API key as the secret value. Never put the key in `app.js`, `index.html`, GitHub, screenshots, or messages.
7. Trigger a new deployment so the secret is available. Open your `pages.dev` URL and click **Services** to test the catalogue.

The API key is read only by `functions/api/services.js` on the server. The browser never receives it.

## Files
- `index.html`, `style.css`, `app.js`: responsive UI
- `functions/api/services.js`: securely requests provider services using `RSS_API_KEY`
- `README.md`: setup and safety notes

## Next migration steps
Implement Cloudflare D1 (or another database), user authentication, role-protected admin pages, verified payment webhooks, wallet ledger, and secure order lifecycle before enabling orders. Never let an unauthenticated public endpoint spend provider balance.
