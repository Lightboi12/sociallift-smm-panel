SocialLift™ SMM Panel — order UI/API update

Files:
- app.js: service order form, estimated provider cost, order status lookup.
- functions/api/order.js: server-side order endpoint.
- functions/api/order-status.js: server-side order status endpoint.
- functions/api/services.js: your existing service catalogue endpoint.

Install:
1. Replace the root app.js in GitHub with this package's app.js.
2. Add functions/api/order.js and functions/api/order-status.js to your repository.
3. Keep functions/api/services.js in its current path.
4. Commit and wait for Cloudflare Pages deployment.

IMPORTANT SAFETY:
The order endpoint is disabled by default. Do NOT set ORDERING_ENABLED=true on a public site until customer authentication, server-side order limits, and verified payment/balance safeguards are implemented. Otherwise anyone may be able to submit orders using your provider balance. This starter does not include customer accounts, wallet ledger, payment verification, or saved order history. Never put RSS_API_KEY in app.js or GitHub.
