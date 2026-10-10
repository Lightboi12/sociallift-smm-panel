SOCIALLIFT - OVERVIEW-ONLY UPDATE

This update changes the Overview dashboard layout to match the screenshot supplied by the user. The New Order, Services, Orders, Wallet, Referrals, Support, and Reseller API page templates are not redesigned by this update.

Files in this ZIP:
- app.js: updates the Overview dashboard content; keeps the other page handlers in this app.js.
- style.css: adds the Overview-specific responsive design.

Install:
1. Download and extract this ZIP.
2. In your GitHub repository root, replace app.js and style.css with the files from this folder.
3. Do not replace index.html, auth-ui.js, customer-care.js, functions/, or wrangler.toml.
4. Commit the changes to main and wait for Cloudflare Pages to deploy.

The Overview statistics are display placeholders (zero balance/orders/spend) until connected to real customer/account data. Service prices and order handling are not changed by this Overview-only design update. Keep your provider API key private.
