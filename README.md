# SocialLift™ SMM Panel

Cloudflare Pages + D1. Plain HTML/CSS/JS front end, serverless functions in `functions/`.

## Structure
```
index.html          public landing page (live prices from your catalogue)
login.html          sign in / register (supports ?ref=CODE)
dashboard.html      customer app: overview, new order, services, orders, wallet, referrals, support
admin.html          admin: stats, orders, users, tickets
assets/css/app.css  design system (navy / purple palette)
assets/js/*         core.js (shared), landing.js, auth.js, dashboard.js, admin.js
functions/_lib/     provider.js (provider adapter), pricing.js, orders.js, guard.js
functions/api/      auth, services, orders, wallet (Paystack), referrals, tickets, admin
migrations/         SQL for your existing database
schema-fresh-install.sql   only for a new empty database
```

## 1. Database (D1 console, in order)
1. Check your ledger table first: `SELECT sql FROM sqlite_master WHERE name='wallet_transactions';`
   It must have `reference` UNIQUE and **no CHECK limiting `type`** (the panel writes types
   `deposit`, `order`, `refund`, `commission`). If it does restrict `type`, tell me and I'll give you a rebuild script.
2. Run `migrations/0001_new_tables.sql`.
3. Run `migrations/0002_referral_paid_column.sql` once (a "duplicate column" error just means it already exists).
4. Make yourself admin: `UPDATE users SET role='admin' WHERE email='you@example.com';`

## 2. Environment variables (Pages → Settings → Variables and Secrets)
| Name | Type | Meaning |
|---|---|---|
| `PROVIDER_API_URL` | text | Your new provider's API endpoint, e.g. `https://provider.com/api/v2` |
| `PROVIDER_API_KEY` | **secret** | Your key from that provider |
| `PRICE_MULTIPLIER` | text | Provider rate → your naira price. Rates in USD, ₦1,500/$ and 30% margin → `1950`. **Ordering stays off until this is set.** |
| `PAYSTACK_SECRET_KEY` | **secret** | Paystack secret key |
| `WELCOME_FOLLOWERS_SERVICE_ID` | text | Provider service ID used for the 500-follower welcome boost |
| `WELCOME_LIKES_SERVICE_ID` | text | Provider service ID for the 500-likes welcome boost |
| `ORDERING_DISABLED` | text | Set to `true` to pause all ordering instantly |

Remove the old `RSS_API_KEY` secret. Paystack webhook URL: `https://YOUR-DOMAIN/api/wallet/webhook`.
Redeploy after changing variables.

## Provider compatibility
The adapter speaks the standard SMM "API v2" (POST `key` + `action` = `services`, `add`, `status`, `balance`),
which most panels use. Only plain "Default" services (link + quantity) are listed; custom-comment/package types are skipped.
All provider calls live in `functions/_lib/provider.js` — if your provider differs, only that file changes.

## How money is kept safe
- Prices are computed on the server from the provider rate; the browser never sets a price.
- An order debits the wallet, creates the order and writes the ledger in one D1 transaction.
- Provider says no → automatic refund. Provider unreachable/unclear → order marked `review` (no resend, no refund) for you to check in Admin → Orders.
- Cancelled/partial orders refund automatically (idempotent: unique ledger references).
- Referral commission (5%) accrues once, when a referred user's paid order completes. Users move it to their wallet themselves.

## Not included
Reseller API for your own customers, admin manual wallet adjustments, and other payment gateways (only Paystack is wired).
